#pragma once

#include "Graph.h"
#include <vector>
#include <cstdint>

struct SearchResult {
    bool found = false;
    std::vector<uint32_t> path;
    std::vector<Edge> path_edges;
    uint32_t nodes_explored = 0;
    double total_cost = 0.0;
};

enum class CostMode {
    DISTANCE,
    TIME
};

SearchResult BFS(const Graph& graph, uint32_t start, uint32_t goal);

SearchResult DFS(const Graph& graph, uint32_t start, uint32_t goal);

SearchResult Dijkstra(
    const Graph& graph,
    uint32_t start,
    uint32_t goal,
    CostMode mode
);

SearchResult AStar(
    const Graph& graph,
    uint32_t start,
    uint32_t goal,
    CostMode mode
);